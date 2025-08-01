package com.example.demo.repository;

import com.example.demo.entity.HardDisk;
import org.springframework.data.jdbc.repository.query.Query;
import org.springframework.data.repository.CrudRepository;

public interface HardDiskRepository extends CrudRepository<HardDisk, Long> {
    @Query("SELECT * FROM hard_disk WHERE disk_id = :diskId")
    HardDisk findByDiskId(String diskId);

    @Query("SELECT * FROM hard_disk WHERE serial_number = :serialNumber")
    HardDisk findBySerialNumber(String serialNumber);

    HardDisk findBySerialNumberAndMountPoint(String serialNumber, String mountPoint);
}